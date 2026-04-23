/**
 * Gemini Platform Adapter
 * Registers the Gemini-specific selectors and message extraction logic.
 */
(() => {
  "use strict";

  const geminiAdapter = {
    id: "gemini",
    name: "Gemini",
    theme: "theme-gemini",
    urlPatterns: [/gemini\.google\.com/],
    userMessageSelector: "user-query, [data-turn-role='user']",
    messageContainerSelector: ".conversation-container, main, [role='main']",
    getMessageText(el) {
      // Extract clean text, avoiding UI elements
      const clone = el.cloneNode(true);
      // Remove buttons, icons, timestamps that aren't part of message content
      clone.querySelectorAll("button, [role='button'], svg, .timestamp, [class*='icon']").forEach(n => n.remove());
      return (clone.textContent || "").replace(/\s+/g, " ").trim();
    },
  };

  window.__ConvNav.Platforms.register("gemini", geminiAdapter);
})();
