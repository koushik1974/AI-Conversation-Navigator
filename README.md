# AI Conversation Navigator

> A lightweight Chrome extension that adds a smart navigation sidebar to ChatGPT, Claude, and Gemini — so you can jump to any message in a long conversation instantly.

---

## 🚀 The Problem

Long AI conversations are painful to navigate. Scrolling through hundreds of messages to find a specific exchange wastes time, and browser find (Ctrl+F) doesn't help when you need positional context. AI Conversation Navigator solves this by indexing every user message and giving you a persistent, scrollable sidebar to jump between them in one click.

---

## Features

-🧭  **Sidebar navigation** 

A fixed sidebar on the right edge of the screen lists every user message as a numbered pill. Click any pill to scroll directly to that message.

-👀 **Hover preview panel**

Hovering over the sidebar reveals a full-width preview panel showing message snippets for all indexed messages, with the currently active one highlighted.

-⌨️**Keyboard navigation**

Press `Alt + ↑` / `Alt + ↓` to step through messages without touching the mouse.

-⏮️**Prev / Next buttons**

Arrow buttons in the sidebar footer let you walk forward or backward through the conversation.

-🔄**Scroll-spy synchronization**

As you scroll manually, the sidebar automatically highlights the nav item matching the message currently visible at the top of the viewport.

-🌐**Cross-platform support**

Works on ChatGPT, Claude, and Gemini with platform-specific themes and selectors.

-⚙️**Dynamic content handling**

Uses a debounced `MutationObserver` to detect new messages as they stream in, without duplicate indexing.

-📦**Collapse / expand**

Click the logo button to collapse the sidebar. A persistent logo trigger remains visible so you can re-open it anytime.

-🎨**Per-platform theming**

Each platform gets a distinct color theme (dark blue for ChatGPT, terracotta for Claude, white for Gemini) to match the host UI.

---

## Demo / Preview

### 🟤 Claude – Sidebar + Preview Panel
![Claude Preview](docs/screenshots/claude-sidebar-preview.png)

### 🔵 ChatGPT – Active Navigation Highlight
![ChatGPT Navigation](docs/screenshots/chatgpt-active-navigation.png)

### 🔄 Scroll Sync Highlight
![Scroll Sync](docs/screenshots/scroll-sync-highlight.png)

### 📱 Compact Sidebar View
![Sidebar](docs/screenshots/sidebar-compact-view.png)

### ⚡ Expand / Collapse Navigator
![Expand](docs/screenshots/navigator-expand-trigger.png)

---

## Installation

This extension is loaded as an unpacked extension during development. No Chrome Web Store listing is required.

1. Clone or download this repository to your machine.
2. Open Chrome and navigate to `chrome://extensions`.
3. Enable **Developer mode** using the toggle in the top-right corner.
4. Click **Load unpacked**.
5. Select the root folder of this project (the folder containing `manifest.json`).
6. Navigate to [chatgpt.com](https://chatgpt.com), [claude.ai](https://claude.ai), or [gemini.google.com](https://gemini.google.com) — the sidebar will appear automatically.

---

## Project Structure

```
ai-conversation-navigator/
├── manifest.json           # Extension manifest (Manifest v3)
├── content.js              # Entry point — detects platform and boots the navigator
├── navigator.js            # Core UI logic — sidebar, preview panel, scroll-spy
├── platforms.js            # Platform registry and shared detection utilities
├── platform-chatgpt.js     # ChatGPT adapter (selectors, theme, text extraction)
├── platform-claude.js      # Claude adapter
├── platform-gemini.js      # Gemini adapter
├── styles.css              # All styles for sidebar, preview panel, and themes
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

### Key file responsibilities

**`manifest.json`** — Declares content scripts and CSS injected into the four supported URLs, specifies icon resources accessible from content script context, and sets `run_at: document_idle` so the extension waits for the DOM to be ready.

**`content.js`** — The bootstrap. Runs once per tab, calls `Platforms.detect()` to identify the host, then hands off to `Navigator.init()`. A guard flag (`__initialized`) prevents double-execution.

**`navigator.js`** — Contains all sidebar and preview panel logic: DOM construction, message registration, nav item creation, scroll-spy via `IntersectionObserver`, `MutationObserver` for new messages, keyboard handler, URL change detection for SPA navigation, and collapse/expand behavior.

**`platforms.js`** — Maintains a registry of platform adapters. Exposes `register()`, `detect()`, and `findUserMessages()` with overlap filtering. Includes a fallback that tries each comma-separated selector individually if the combined selector fails.

**`platform-*.js`** — Each file registers one adapter with: a URL pattern array, a CSS selector for user messages, a message container selector, a theme class name, and a `getMessageText()` function for clean text extraction.

**`styles.css`** — CSS custom properties drive all theming. Four theme blocks (`theme-chatgpt`, `theme-claude`, `theme-gemini`, and a default) override the same set of variables. Responsive breakpoints hide the preview panel on narrow viewports and scale down the sidebar on mobile.

---

---

## 🧠 How It Works (High Level)

### 1. Platform Detection
Detects whether you're on ChatGPT, Claude, or Gemini

### 2. Message Indexing
Finds and tracks user messages using platform-specific selectors

### 3. Sidebar Sync
Keeps sidebar, preview panel, and chat perfectly in sync

### 4. Smart Observers
- `MutationObserver` → detects new messages  
- `IntersectionObserver` → tracks scroll position  

### 5. Smooth Navigation
Handles:
- clicks  
- keyboard navigation  
- scroll syncing  
- SPA route changes  

---

## ⚙️ Tech Stack

- Vanilla JavaScript (ES2020)
- Chrome Extension API (Manifest v3)
- MutationObserver
- IntersectionObserver
- CSS Custom Properties

---

## 🎯 Design Philosophy

- **No frameworks** → lightweight & fast  
- **Platform adapters** → easy maintenance  
- **Debounced observers** → performance optimized  
- **Navigation lock** → smooth UX without glitches  

---

## 🚧 Future Improvements

- 🔍 In-chat search  
- ⚙️ Settings panel  
- 🤖 AI response indexing  
- 📤 Export conversations  
- ⚡ Performance optimization for large chats  
- 🦊 Firefox support  

---

## 🤝 Contributing

1. Fork the repo  
2. Create a feature branch  
3. Test across platforms  
4. Open a PR  

---

## 📜 License

MIT License
