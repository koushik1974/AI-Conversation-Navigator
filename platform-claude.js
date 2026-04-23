/**
 * Claude Platform Adapter
 * Registers the Claude-specific selectors and message extraction logic.
 */
(() => {
  "use strict";

  const claudeAdapter = {
    id: "claude",
    name: "Claude",
    theme: "theme-claude",
    urlPatterns: [/claude\.ai/],
    // Primary selector + two structural fallbacks
    userMessageSelector: [
      "[data-testid='user-message']",
      ".font-user-message",
      "[class*='human-turn'] [class*='prose']"
    ].join(", "),
    messageContainerSelector: "[class*='conversation'], main",
    getMessageText(el) {
      return (el.textContent || "").replace(/\s+/g, " ").trim();
    },
  };

  window.__ConvNav.Platforms.register("claude", claudeAdapter);
})();
