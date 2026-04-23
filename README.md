# AI Conversation Navigator

> A lightweight Chrome extension that adds a smart navigation sidebar to ChatGPT, Claude, and Gemini — so you can jump to any message in a long conversation instantly.

---

## The Problem

Long AI conversations are painful to navigate. Scrolling through hundreds of messages to find a specific exchange wastes time, and browser find (Ctrl+F) doesn't help when you need positional context. AI Conversation Navigator solves this by indexing every user message and giving you a persistent, scrollable sidebar to jump between them in one click.

---

## Features

- **Sidebar navigation** — A fixed sidebar on the right edge of the screen lists every user message as a numbered pill. Click any pill to scroll directly to that message.
- **Hover preview panel** — Hovering over the sidebar reveals a full-width preview panel showing message snippets for all indexed messages, with the currently active one highlighted.
- **Keyboard navigation** — Press `Alt + ↑` / `Alt + ↓` to step through messages without touching the mouse.
- **Prev / Next buttons** — Arrow buttons in the sidebar footer let you walk forward or backward through the conversation.
- **Scroll-spy synchronization** — As you scroll manually, the sidebar automatically highlights the nav item matching the message currently visible at the top of the viewport.
- **Cross-platform support** — Works on ChatGPT, Claude, and Gemini with platform-specific themes and selectors.
- **Dynamic content handling** — Uses a debounced `MutationObserver` to detect new messages as they stream in, without duplicate indexing.
- **Collapse / expand** — Click the logo button to collapse the sidebar. A persistent logo trigger remains visible so you can re-open it anytime.
- **Per-platform theming** — Each platform gets a distinct color theme (dark blue for ChatGPT, terracotta for Claude, white for Gemini) to match the host UI.

---

## Demo / Preview

> _Screenshots and GIFs coming soon._
>
> Place demo assets in a `/docs/screenshots/` folder and link them here.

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

## How It Works

### 1. Platform Detection

When the content script runs, `Platforms.detect()` iterates registered adapters and tests each one's `urlPatterns` array against the current `location.hostname + pathname`. The first match is returned as the active platform adapter.

### 2. Message Detection

`Navigator.scanExisting()` calls `Platforms.findUserMessages()`, which runs the adapter's `userMessageSelector` against the live DOM. If the combined selector throws (e.g. due to an invalid partial selector), the utility falls back to trying each comma-separated part individually and accumulates results.

Before registering any element, `filterOverlaps()` removes ancestor elements when a descendant is also matched — preventing a parent container and its child message from both being indexed.

Each matched element is checked for a `data-cnav-registered` attribute to avoid duplicate registration. Once registered, the element gets a stable `data-cnav-uid` attribute and a nav pill is appended to the sidebar list.

### 3. Sidebar and Preview Panel Sync

`setActive(item)` is the single function responsible for updating highlight state. It removes the `cnav-active` class from the previous active pill, applies it to the new one, scrolls the pill into view within the sidebar list, calls `syncPreviewHighlight()` to mirror the state in the open preview panel, and calls `highlightMessage()` to add a `cnav-active-message` class to the corresponding DOM element in the chat.

The preview panel is built lazily on first hover, populated from the existing nav items (no additional DOM scanning), and cached by message count — it only re-renders when new messages are added.

### 4. MutationObserver Handling

A `MutationObserver` watches `document.body` for `childList` changes with `subtree: true`. All mutations are debounced with a 300 ms timer — rapid streaming updates collapse into a single `scanExisting()` call at the trailing edge, keeping CPU usage low during long AI responses.

### 5. Navigation Flow

**Click on nav pill:**
1. Navigation lock is set (900 ms) to prevent scroll-spy from immediately overriding the selection.
2. `message.scrollIntoView()` is called with smooth behavior.
3. `setActive(item)` updates all visual state.

**Keyboard (`Alt + ↑ / ↓`) or Prev/Next buttons:**
1. `navigateStep(direction)` finds the current active index and increments/decrements it.
2. The same lock + scroll + `setActive` sequence runs.

**Scroll-spy:**
An `IntersectionObserver` watches all registered message elements. A `visibleMessages` Set tracks currently intersecting elements across callbacks (since each callback only reports *changed* entries). On each callback, messages are sorted by their `getBoundingClientRect().top` and the topmost one activates its nav item — but only if the navigation lock is not active.

**SPA navigation:**
A 500 ms `setInterval` compares `location.href` to the last known URL. On change, `reset()` clears all indexed state and re-runs `waitForFirstMessage()` → `scanExisting()`.

---

## Tech Stack

- **Vanilla JavaScript (ES2020)** — No frameworks, no build step.
- **Chrome Extensions API (Manifest v3)** — Content scripts, `web_accessible_resources` for icon URLs.
- **`MutationObserver`** — Tracks dynamic DOM changes as conversations load.
- **`IntersectionObserver`** — Powers scroll-spy with low overhead.
- **CSS custom properties** — Single-token theming for all four platform variants.

---

## Design Decisions

**Why platform adapters?**
Each AI platform uses different DOM structures and class names that can change independently. Separating per-platform logic into adapter files means a selector change on Claude.ai only requires editing `platform-claude.js` — the core navigator is untouched.

**Why selector fallback logic?**
CSS selector strings combining multiple selectors with commas can fail entirely if any one part is invalid in a given browser version. The fallback splits and tries each selector independently, accumulates valid results, and logs diagnostics when `DEBUG` is enabled — making it resilient to partial selector failures.

**Why debounce the `MutationObserver`?**
AI platforms stream responses token by token, triggering dozens of DOM mutations per second. Without debouncing, `scanExisting()` would run on every token, wasting CPU and causing flicker. The 300 ms trailing debounce collapses bursts into a single pass after streaming settles.

**Why a navigation lock?**
Without a lock, clicking a nav pill would scroll the viewport, which would immediately fire the `IntersectionObserver`, which would potentially re-evaluate the active item based on what's now visible — potentially undoing the click. The 900 ms lock window gives the smooth scroll animation time to complete before scroll-spy resumes.

---

## Future Improvements

- **In-conversation search** — Filter nav pills by keyword to find a specific message in long conversations.
- **Settings panel** — Options for sidebar position (left/right), theme override, and toggling features.
- **Assistant message indexing** — Optionally index AI responses alongside user messages.
- **Export** — Copy all messages as a numbered list or Markdown document.
- **Performance profiling** — Benchmark `scanExisting()` on very long conversations (500+ messages) and consider virtualized rendering for the nav list.
- **Firefox support** — The extension uses standard Manifest v3 APIs; a WebExtensions port should be straightforward.

---

## Contributing

Contributions are welcome. To get started:

1. Fork the repository and create a feature branch.
2. Load the extension as unpacked (see [Installation](#installation)) and test across all three platforms.
3. Keep platform-specific changes inside the relevant `platform-*.js` file.
4. Open a pull request with a clear description of the change and which platforms were tested.

Please open an issue before starting large refactors.

---

## License

MIT License — see `LICENSE` for details.
